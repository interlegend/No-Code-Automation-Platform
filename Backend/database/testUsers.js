import { createUser, getUserById, getAllUsers } from "./users.js";

const user = createUser("user_101", "student@example.com", "demo_hash");

console.log("INSERT RESULT:", user);

const retrievedUser = getUserById("user_101");
console.log("RETRIEVED USER:", retrievedUser);

const allUsers = getAllUsers();
console.log("ALL USERS:", allUsers);
