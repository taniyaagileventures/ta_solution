import { Suspense } from "react";
import { Spinner } from "@/components/ui";
import EditJobRequestClient from "./edit-client";

export default function EditJobRequestPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <EditJobRequestClient />
    </Suspense>
  );
}
