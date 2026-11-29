# React 18 Concurrent Rendering

Before React 18, rendering was synchronous: once React started updating the screen, it could not stop until it finished. A large update, such as filtering a list of ten thousand items, would block the browser, and typing in an input would feel laggy. React 18 introduced concurrent rendering, which lets React prepare several versions of the UI at once and interrupt less important work to handle urgent updates first.

## Urgent versus non-urgent updates

Typing, clicking and pressing keys are urgent: the user expects immediate feedback. Updating a filtered results list is less urgent: a small delay is fine. React 18 lets you tell React which is which.

## useTransition

`useTransition` marks a state update as non-urgent:

```jsx
const [isPending, startTransition] = useTransition();

function handleChange(e) {
  setQuery(e.target.value);            // urgent: the input updates instantly
  startTransition(() => {
    setFilter(e.target.value);         // non-urgent: the list can wait
  });
}
```

While the transition runs, `isPending` is true, so you can show a spinner or dim the old results. If the user keeps typing, React throws away the outdated work and starts on the newest value.

## useDeferredValue

`useDeferredValue` is similar, but you use it when you receive a value instead of setting it, for example a prop from a parent:

```jsx
const deferredQuery = useDeferredValue(query);
const results = useMemo(() => filterCourses(deferredQuery), [deferredQuery]);
```

The input shows `query` immediately, while the expensive list uses the slightly delayed `deferredQuery`.

## Automatic batching

React 18 batches multiple state updates into a single re-render everywhere, including inside promises, timeouts and native event handlers. Before, batching only happened inside React event handlers. This means fewer renders and better performance without any code changes.

## Suspense

Suspense lets a component wait for something, such as lazy-loaded code or data, while showing a fallback:

```jsx
<Suspense fallback={<Spinner />}>
  <CourseDetails />
</Suspense>
```

## Common mistakes

- Wrapping urgent updates, like the input value itself, in startTransition. The input will feel slow.
- Expecting transitions to make slow code fast. They keep the page responsive, but the work still has to happen; use useMemo and virtualization for truly heavy lists.
- Forgetting to switch to `createRoot` from `react-dom/client`. The old `ReactDOM.render` runs in legacy mode without concurrent features.
