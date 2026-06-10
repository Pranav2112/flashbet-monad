import fs from "fs";
import path from "path";

export type AuthProvider = "email" | "google" | "apple";

export interface User {
  id: string;
  email: string;
  passwordHash?: string;
  name?: string;
  image?: string;
  provider: AuthProvider;
  createdAt: string;
}

const DATA_DIR = path.join(process.cwd(), ".data");
const USERS_FILE = path.join(DATA_DIR, "users.json");

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(USERS_FILE)) fs.writeFileSync(USERS_FILE, "[]");
}

function readUsers(): User[] {
  ensureStore();
  return JSON.parse(fs.readFileSync(USERS_FILE, "utf-8")) as User[];
}

function writeUsers(users: User[]) {
  ensureStore();
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
}

export function findUserByEmail(email: string) {
  return readUsers().find((u) => u.email === email.toLowerCase());
}

export function findUserById(id: string) {
  return readUsers().find((u) => u.id === id);
}

export function createUser(user: Omit<User, "createdAt">) {
  const users = readUsers();
  const email = user.email.toLowerCase();

  if (users.some((u) => u.email === email)) {
    throw new Error("User already exists");
  }

  const newUser: User = {
    ...user,
    email,
    createdAt: new Date().toISOString(),
  };

  users.push(newUser);
  writeUsers(users);
  return newUser;
}

export function updateUser(id: string, data: Partial<User>) {
  const users = readUsers();
  const index = users.findIndex((u) => u.id === id);
  if (index === -1) return null;

  users[index] = { ...users[index], ...data };
  writeUsers(users);
  return users[index];
}

export function upsertOAuthUser(data: {
  email: string;
  name?: string;
  image?: string;
  provider: "google" | "apple";
}) {
  const existing = findUserByEmail(data.email);
  if (existing) {
    return updateUser(existing.id, {
      name: data.name ?? existing.name,
      image: data.image ?? existing.image,
      provider: data.provider,
    })!;
  }

  return createUser({
    id: crypto.randomUUID(),
    email: data.email,
    name: data.name,
    image: data.image,
    provider: data.provider,
  });
}
