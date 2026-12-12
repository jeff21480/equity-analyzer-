import { reportError } from "../lib/errlog.js";
import { Component } from "react";
import { sk } from "../lib/tr.js";

// Catches a crash in one part of the app so the whole screen does not go black.
// Shows a short message with "Try again"; the rest of the app keeps working.
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    console.error("UI error:", error, info?.componentStack);
    reportError("ui", error?.message || String(error), String(info?.componentStack || "").trim().split("\n").slice(0, 3).map((l) => l.trim()).join(" < "));
  }
  componentDidUpdate(prev) {
    // switching tab / closing a detail resets the boundary
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }
  render() {
    if (!this.state.error) return this.props.children;
    const cz = this.props.lang !== "en";
    const box = (
      <section className="card" role="alert" style={{ textAlign: "center", padding: 28 }}>
        <h2 style={{ fontSize: 18 }}>{cz ? sk("Tuhle část se nepodařilo zobrazit") : "This part could not be displayed"}</h2>
        <p className="muted">{cz ? sk("Něco se pokazilo při načítání dat. Ostatní části aplikace fungují dál.") : "Something went wrong while loading data. The rest of the app keeps working."}</p>
        <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
          <button className="btn" onClick={() => this.setState({ error: null })}>{cz ? sk("Zkusit znovu") : "Try again"}</button>
          {this.props.onBack && <button className="btn secondary" onClick={() => { this.setState({ error: null }); this.props.onBack(); }}>{cz ? sk("Zpět") : "Back"}</button>}
        </div>
      </section>
    );
    return this.props.overlay ? <div className="modal-backdrop" onClick={() => this.props.onBack?.()}><div onClick={(e) => e.stopPropagation()} style={{ width: "min(520px, calc(100vw - 24px))" }}>{box}</div></div> : box;
  }
}
