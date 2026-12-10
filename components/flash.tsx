import { Notice } from "./ui";

export function Flash({ msg }: { msg?: string }) {
  if (!msg) return null;
  const bad = /can't|required|not found|taken|need|only|no account|type /i.test(msg);
  return <div className="mb-4"><Notice tone={bad ? "bad" : "ok"}>{msg}</Notice></div>;
}
