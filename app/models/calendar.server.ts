// app/models/calendar.server.ts
import { authenticate } from "../shopify.server";

interface EventData {
  title: string;
  description: string;
  startDate: string; // ISO format: "2025-02-28"
  startTime: string; // 24-hour format: "18:00"
  endDate?: string;   // ISO format: "2025-02-28"
  endTime?: string;   // 24-hour format: "20:00"
  productId?: string;
}

/**
 * Create an event in the Shopify Calendar App
 */
export async function createCalendarEvent(request: Request, eventData: EventData) {
  const { admin } = await authenticate.admin(request);
  
  // Format dates for the Calendar API
  const startDateTime = `${eventData.startDate}T${eventData.startTime}:00`;
  
  // If end date/time not provided, default to 2 hours after start
  let endDateTime;
  if (eventData.endDate && eventData.endTime) {
    endDateTime = `${eventData.endDate}T${eventData.endTime}:00`;
  } else {
    // Default to 2 hours after start time
    const startDate = new Date(startDateTime);
    const endDate = new Date(startDate.getTime() + 2 * 60 * 60 * 1000);
    endDateTime = endDate.toISOString().split('.')[0];
  }
  
  // Create the calendar event using Shopify's Calendar API
  try {
    // This is a simplified example - the actual mutation would depend on Shopify's Calendar API
    const response = await admin.graphql(`
      mutation calendarEventCreate($input: CalendarEventCreateInput!) {
        calendarEventCreate(input: $input) {
          calendarEvent {
            id
            title
          }
          userErrors {
            field
            message
          }
        }
      }
    `, {
      variables: {
        input: {
          title: eventData.title,
          description: eventData.description,
          start: startDateTime,
          end: endDateTime,
          // If we have a product ID, link this calendar event to the product
          resourceReferences: eventData.productId ? [
            {
              id: eventData.productId,
              resourceType: "PRODUCT"
            }
          ] : []
        }
      }
    });
    
    const responseJson = await response.json();
    
    // Check for errors
    if (responseJson.data?.calendarEventCreate?.userErrors?.length > 0) {
      throw new Error(`Failed to create calendar event: ${responseJson.data.calendarEventCreate.userErrors[0].message}`);
    }
    
    return responseJson.data?.calendarEventCreate?.calendarEvent;
  } catch (error) {
    console.error("Error creating calendar event:", error);
    throw error;
  }
}

/**
 * Sync a product event to the calendar
 */
export async function syncEventToCalendar(request: Request, productId: string) {
  const { admin } = await authenticate.admin(request);
  
  // Get the event details
  const response = await admin.graphql(`
    query GetEvent($id: ID!) {
      product(id: $id) {
        id
        title
        description
        metafields(first: 10) {
          edges {
            node {
              namespace
              key
              value
            }
          }
        }
      }
    }
  `, {
    variables: {
      id: productId,
    }
  });
  
  const eventJson = await response.json();
  const event = eventJson.data.product;
  
  // Extract event details from metafields
  const metafields = {};
  event.metafields.edges.forEach(edge => {
    const meta = edge.node;
    if (!metafields[meta.namespace]) metafields[meta.namespace] = {};
    metafields[meta.namespace][meta.key] = meta.value;
  });
  
  const eventDate = metafields.event?.date;
  const eventTime = metafields.event?.time || "19:00"; // Default to 7 PM if no time specified
  
  // Calculate end time (default to 2 hours after start)
  const startDate = new Date(`${eventDate}T${eventTime}`);
  const endDate = new Date(startDate.getTime() + 2 * 60 * 60 * 1000);
  const endTime = endDate.toTimeString().substring(0, 5);
  
  // Create the calendar event
  const calendarEvent = await createCalendarEvent(request, {
    title: event.title,
    description: event.description || "Comedy show",
    startDate: eventDate,
    startTime: eventTime,
    endDate: eventDate, // Same day
    endTime: endTime,
    productId: event.id
  });
  
  return calendarEvent;
}

/**
 * Get all events from the Calendar App
 */
export async function getCalendarEvents(request: Request) {
  const { admin } = await authenticate.admin(request);
  
  try {
    // The actual query would depend on Shopify's Calendar API
    const response = await admin.graphql(`
      query GetCalendarEvents {
        calendarEvents(first: 50) {
          edges {
            node {
              id
              title
              description
              start
              end
              resourceReferences {
                id
                resourceType
              }
            }
          }
        }
      }
    `);
    
    const eventsJson = await response.json();
    return eventsJson.data.calendarEvents.edges.map(edge => edge.node);
  } catch (error) {
    console.error("Error fetching calendar events:", error);
    throw error;
  }
}