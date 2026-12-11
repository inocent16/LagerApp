import { Title } from "@solidjs/meta";
import { Loading } from "solid-js";
import { env } from "virtual:solid-env/client";
import { Router } from "./router";
import "./styles/global.css";

export default function App() {
  return (
    <Router>
      {(props) => (
        <>
          <Title>{env.VITE_APP_NAME}</Title>
          <Loading fallback={<main class="page-shell">LagerApp wird geladen …</main>}>
            {props.children}
          </Loading>
        </>
      )}
    </Router>
  );
}
