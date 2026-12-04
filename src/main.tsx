import "./polyfills";
import "./styles.css";

const [{ createRoot }, { default: App }, React] = await Promise.all([
  import("react-dom/client"),
  import("./App"),
  import("react"),
]);

createRoot(document.getElementById("root")!).render(
  React.createElement(React.StrictMode, null, React.createElement(App)),
);
