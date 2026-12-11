import { useEffect, useState } from "react";
import { useSegments } from "expo-router";
import toastService from "../../services/toastService";
import ToastNotification from "./ToastNotification";

// Create-listing screens already subscribe and render their own toast.
export default function GlobalToast() {
  const segments = useSegments();
  const [toast, setToast] = useState(null);
  const inListingFlow = segments[0] === "create-listing";

  useEffect(() => toastService.subscribe((event) => {
    if (!inListingFlow) setToast({ ...event, id: Date.now() + Math.random() });
  }), [inListingFlow]);

  useEffect(() => {
    if (inListingFlow) setToast(null);
  }, [inListingFlow]);

  if (!toast || inListingFlow) return null;
  return (
    <ToastNotification
      key={toast.id}
      visible
      message={toast.message}
      type={toast.type}
      duration={toast.duration}
      onHide={() => setToast((current) => current?.id === toast.id ? null : current)}
    />
  );
}
