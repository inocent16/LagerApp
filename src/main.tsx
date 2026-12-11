import { render } from "@solidjs/web";
import App from "./App";
import "./styles/global.css";
import "./styles/app.css";

const root = document.getElementById("root");
if (!root) throw new Error("App root element #root was not found.");

render(() => <App />, root);
