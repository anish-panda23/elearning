# Building Express REST APIs

A REST API exposes your data as resources that clients can read and change using standard HTTP methods. In Express, every endpoint is a combination of a method, a path and a handler function.

## HTTP methods and their meaning

- **GET** reads data and must never change anything. GET /courses returns a list of courses.
- **POST** creates something new. POST /orders creates an order.
- **PUT** replaces a resource, while **PATCH** updates part of it.
- **DELETE** removes a resource.

Use nouns in paths, not verbs: /courses/123 rather than /getCourse?id=123. The HTTP method already says what you are doing.

## Routers and controllers

Keep code organised by splitting it in two. A **router** maps paths to functions, and a **controller** holds the logic.

```js
// routes/course-routes.js
const router = express.Router();
router.get("/", getAllCourses);
router.get("/:id", getCourseById);
router.post("/", authenticate, createCourse);
module.exports = router;

// app.js
app.use("/courses", courseRoutes);
```

Here `authenticate` is middleware: it runs before `createCourse` and stops the request if the user is not logged in.

## Status codes

Status codes tell the client what happened without reading the body:

- 200 OK and 201 Created for success.
- 400 Bad Request when the input is invalid.
- 401 Unauthorized when there is no valid login, and 403 Forbidden when the user is logged in but not allowed.
- 404 Not Found when the resource does not exist.
- 500 Internal Server Error for unexpected failures.

## Error handling

Wrap async controller code in try/catch. If you forget, a rejected promise can crash the request or leave it hanging. A common pattern is a central error middleware with four arguments, `(err, req, res, next)`, registered after all routes, so every error returns a consistent JSON shape like `{ success: false, message }`.

## Validation and security

Never trust the request body. Validate it with a library such as Joi or Zod before using it. Add rate limiting to login and other expensive routes, use helmet for safe headers, and never return sensitive fields like password hashes or other users' emails in responses.

## Common mistakes

- Sending two responses for one request, which causes "Cannot set headers after they are sent". Always `return` after `res.json(...)` inside an if.
- Forgetting `express.json()` middleware, so `req.body` is undefined.
- Using GET for actions that change data, which browsers and caches may repeat.
