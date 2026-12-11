import { Title } from "@solidjs/meta";
import { Loading } from "solid-js";
import { Router } from "./router";
import "./app.css";

export default function App() {
  return (
    <Router>
      {(props) => (
        <>
          <Title>LagerApp – Bestände im Blick</Title>
          <Loading fallback={<main class="loading-line">LagerApp wird geladen …</main>}>
            {props.children}
          </Loading>
        </>
      )}
    </Router>
  );
}