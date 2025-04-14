// app/services/emailService.server.ts
import QRCode from "qrcode";

interface Ticket {
  id: string;
  type: string;
  qrCode: string;
}

interface OrderLineItem {
  id: string;
  name: string;
  quantity: number;
  variant?: {
    product?: {
      id: string;
    }
  }
}

interface Order {
  id: string;
  name: string;
  customer?: {
    email?: string;
  };
  lineItems: {
    edges: Array<{
      node: OrderLineItem;
    }>;
  };
}

interface Event {
  id: string;
  title: string;
  metafields: {
    edges: Array<{
      node: {
        namespace: string;
        key: string;
        value: string;
      }
    }>
  };
}

/**
 * Generate a QR code for a ticket
 * @param {string} ticketId - ID of the ticket
 * @param {string} validationURL - URL where the QR code will be verified
 */
async function generateQRCode(ticketId: string, validationURL: string): Promise<string> {
  const url = `${validationURL}?ticket=${encodeURIComponent(ticketId)}`;
  return await QRCode.toDataURL(url);
}

/**
 * Send a ticket email to a customer
 * @param {object} admin - Shopify admin API client
 * @param {object} order - Order data
 * @param {object} event - Event data
 * @param {string} shopDomain - Shop domain for URL generation
 */
export async function sendTicketEmail(admin: any, order: Order, event: Event, shopDomain: string): Promise<boolean> {
  // Generate QR code data URLs for each ticket
  const tickets: Ticket[] = [];
  
  for (const lineItem of order.lineItems.edges.map(edge => edge.node)) {
    // Skip if not for this event
    if (lineItem.variant?.product?.id !== event.id) continue;
    
    for (let i = 0; i < lineItem.quantity; i++) {
      const ticketId = `${order.id}-${lineItem.id}-${i}`;
      
      // Validation URL is your app's check-in verification endpoint
      const validationURL = `https://${shopDomain}/apps/check-in/verify`;
      
      const qrCode = await generateQRCode(ticketId, validationURL);
      
      tickets.push({
        id: ticketId,
        type: lineItem.name,
        qrCode
      });
    }
  }
  
  // Extract event details
  const eventMetafields: Record<string, Record<string, string>> = {};
  event.metafields.edges.forEach(edge => {
    const meta = edge.node;
    if (!eventMetafields[meta.namespace]) eventMetafields[meta.namespace] = {};
    eventMetafields[meta.namespace][meta.key] = meta.value;
  });
  
  const eventDate = eventMetafields.event?.date || "";
  const eventTime = eventMetafields.event?.time || "";
  
  // Format the email
  const emailHtml = `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .ticket { margin-bottom: 30px; border: 1px solid #ddd; padding: 20px; }
        .event-info { margin-bottom: 20px; }
        .qr-code { text-align: center; margin: 20px 0; }
        .footer { margin-top: 30px; font-size: 12px; color: #777; }
      </style>
    </head>
    <body>
      <h1>Your Tickets for ${event.title}</h1>
      
      <div class="event-info">
        <p><strong>Event:</strong> ${event.title}</p>
        <p><strong>Date:</strong> ${eventDate}</p>
        <p><strong>Time:</strong> ${eventTime}</p>
        <p><strong>Order #:</strong> ${order.name}</p>
      </div>
      
      <p>Please present the QR code(s) below at the door for entry:</p>
      
      ${tickets.map(ticket => `
        <div class="ticket">
          <h3>Ticket: ${ticket.type}</h3>
          <div class="qr-code">
            <img src="${ticket.qrCode}" alt="Ticket QR Code" style="max-width: 250px;">
          </div>
          <p style="text-align: center;">Ticket ID: ${ticket.id}</p>
        </div>
      `).join('')}
      
      <div class="footer">
        <p>If you have any questions, please contact us.</p>
        <p>Thank you for your purchase!</p>
      </div>
    </body>
    </html>
  `;
  
  // Get customer email
  const customerEmail = order.customer?.email;
  if (!customerEmail) {
    console.error("No customer email found for order:", order.id);
    return false;
  }
  
  try {
    // Send the email using Shopify's email API
    const response = await admin.graphql(`
      mutation emailCreate($email: EmailInput!) {
        emailCreate(email: $email) {
          email {
            id
          }
          userErrors {
            field
            message
          }
        }
      }
    `, {
      variables: {
        email: {
          to: customerEmail,
          from: `noreply@${shopDomain}`,
          subject: `Your Tickets for ${event.title}`,
          html: emailHtml,
        }
      }
    });
    
    const responseJson = await response.json();
    
    if (responseJson.data.emailCreate.userErrors.length > 0) {
      console.error("Failed to send email:", responseJson.data.emailCreate.userErrors);
      return false;
    }
    
    return true;
  } catch (error) {
    console.error("Error sending email:", error);
    return false;
  }
}

/**
 * Set up webhook handler for order creation to automatically send tickets
 */
export function setupOrderWebhook(app: any) {
  // Register the webhook for order creation
  app.webhooks.addHandlers({
    ORDERS_CREATE: {
      deliveryMethod: app.webhooks.DeliveryMethod.Http,
      callbackUrl: "/webhooks/orders/create",
      callback: async (topic: string, shop: string, body: string, webhookId: string) => {
        const payload = JSON.parse(body);
        
        // Process the order to check if it contains tickets to any events
        // This would need a more robust implementation to check line items and match them to events
        
        // Here's a simplified example of what this might look like:
        const order = payload;
        
        // For each line item, check if it's an event ticket and send tickets if needed
        // This would require an API call to get more details about the products
        
        console.log(`Received order webhook for shop ${shop}, order ${order.id}`);
        
        // The actual implementation would need to fetch event details and send tickets
        // for each event ticket in the order
      },
    },
  });
}