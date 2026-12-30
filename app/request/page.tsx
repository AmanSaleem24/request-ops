import type { Metadata } from "next";
import RequestForm from "./request-form";

export const metadata: Metadata = {
  title: "Request a service",
  description: "Tell us what you need and our operations team will follow up.",
};

export default function RequestPage() {
  return <RequestForm />;
}
