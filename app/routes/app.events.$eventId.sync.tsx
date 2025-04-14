// app/routes/app.events.$eventId.sync.tsx
import { ActionFunctionArgs, redirect } from "@remix-run/node";
import { authenticate } from "../shopify.server";
import { syncEventToCalendar } from "../models/calendar.server";

export async function action({ request, params }: ActionFunctionArgs) {
  const { eventId } = params;
  
  if (!eventId) {
    return redirect("/app/events");
  }
  
  try {
    // Sync the event to the calendar
    await syncEventToCalendar(request, eventId);
    
    // Redirect back to the event page with a success parameter
    return redirect(`/app/events/${eventId}?sync=success`);
  } catch (error) {
    console.error("Failed to sync event to calendar:", error);
    return redirect(`/app/events/${eventId}?sync=error&message=${encodeURIComponent(error.message)}`);
  }
}

// This route doesn't render anything - it's just an action endpoint
export default function EventSync() {
  return null;
}