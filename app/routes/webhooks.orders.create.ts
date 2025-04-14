// app/routes/webhooks.orders.create.ts
import { json } from "@remix-run/node";
import { authenticate } from "../shopify.server";
import { sendTicketEmail } from "../services/emailService.server";

export const action = async ({ request }) => {
  const { admin, session } = await authenticate.webhook(request);
  
  // Get the webhook payload
  const text = await request.text();
  const payload = JSON.parse(text);
  
  try {
    // Process the order
    const order = payload;
    const shopDomain = session.shop;
    
    // Check each line item to see if it's an event ticket
    for (const item of order.line_items) {
      // Get the product to check if it's an event
      const productResponse = await admin.graphql(`
        query GetProduct($id: ID!) {
          product(id: $id) {
            id
            title
            productType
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
          id: `gid://shopify/Product/${item.product_id}`,
        }
      });
      
      const productJson = await productResponse.json();
      const product = productJson.data.product;
      
      // Check if this is an event product
      if (product.productType === "Event") {
        // Format the order in the structure expected by the email service
        const formattedOrder = {
          id: order.id.toString(),
          name: order.name,
          customer: {
            email: order.email
          },
          lineItems: {
            edges: order.line_items.map(lineItem => ({
              node: {
                id: lineItem.id.toString(),
                name: lineItem.name,
                quantity: lineItem.quantity,
                variant: {
                  product: {
                    id: `gid://shopify/Product/${lineItem.product_id}`
                  }
                }
              }
            }))
          }
        };
        
        // Send the ticket email
        await sendTicketEmail(admin, formattedOrder, product, shopDomain);
        
        // We've found and processed an event, so break out of the loop
        break;
      }
    }
    
    return json({ success: true });
  } catch (error) {
    console.error("Error processing order webhook:", error);
    return json({ success: false, error: error.message });
  }
};