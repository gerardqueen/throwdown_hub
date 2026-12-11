"use client";

export function PrintButton() {
  return <button type="button" onClick={() => window.print()} className="btn-primary btn-sm">Print / save PDF</button>;
}
