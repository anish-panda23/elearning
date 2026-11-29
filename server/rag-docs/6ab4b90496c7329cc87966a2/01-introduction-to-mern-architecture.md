# Introduction to MERN Architecture

MERN is a full stack JavaScript architecture made of four technologies: MongoDB, Express, React and Node.js. The big advantage of MERN is that one language, JavaScript, is used everywhere: in the browser, on the server and even in the database queries. That means a developer can move between the frontend and backend without switching mental models.

## The four layers

**MongoDB** is a NoSQL document database. Instead of tables and rows, it stores documents that look like JSON objects. A course in our platform is one document that contains its title, price, level and an array of lectures. Because documents can nest data, related information often lives together, which makes reads fast.

**Express** is a minimal web framework that runs on Node.js. It handles routing (deciding which function runs for GET /courses or POST /orders), middleware (functions that run before your route, such as authentication or logging) and sending responses as JSON.

**React** is the frontend library. It builds the user interface out of components, small reusable pieces such as a CourseCard or a FilterPanel. React keeps the screen in sync with the data in state, re-rendering only what changed.

**Node.js** is the runtime that lets JavaScript run on the server. It uses a single thread with an event loop, which makes it very efficient for I/O-heavy work like talking to databases and APIs.

## How a request flows

1. The user clicks "Buy course" in the React app.
2. React sends an HTTP request with axios to the Express API, including a JWT token in the Authorization header.
3. Express middleware verifies the token, then the route handler (controller) runs.
4. The controller uses Mongoose to read or write MongoDB.
5. Express sends a JSON response back, and React updates its state so the UI changes.

## Common mistakes

- Putting business logic in React components instead of the API. The server must always validate data, because anything in the browser can be changed by the user.
- Forgetting CORS. The browser blocks requests from one origin (localhost:5173) to another (localhost:5001) unless the server allows it.
- Storing secrets in the frontend. Anything in React code is public. API keys belong in the server's .env file only.

## Why MERN is popular

One language across the stack, a huge npm ecosystem, JSON from database to browser with no conversion, and easy deployment with Docker make MERN a common choice for startups and for learning full stack development.
