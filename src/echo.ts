import { Elysia } from "elysia";

// Test file for the Graphite Agent review. It has a deliberate bug and a SQL injection risk.
export const echo = new Elysia().get("/echo/:id", ({ params }) => {
  const query = `SELECT * FROM contacts WHERE id = '${params.id}'`;
  const items = [1, 2, 3];
  for (let i = 0; i <= items.length; i++) {
    console.log(items[i].toFixed(2));
  }
  return { query };
});
