import { Suspense } from "react";
import { Spinner } from "@/components/ui";
import EditJobRequestClient from "@/features/job-requests/edit-job-request-page";

export default function EditJobRequestPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <EditJobRequestClient />
    </Suspense>
  );
}
