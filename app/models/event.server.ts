// app/models/event.server.ts
import { authenticate } from "../shopify.server";
import { json } from "@remix-run/node";

interface TicketType {
  name: string;
  price: string;
  quantity: number;
}

interface EventData {
  title: string;
  description: string;
  date: string;
  time: string;
  isRecurring: boolean;
  recurrencePattern?: string;
  ticketTypes?: TicketType[];
}

export async function createEvent(request: Request, eventData: EventData) {
  const { admin, session } = await authenticate.admin(request);
  
  // Create a product in Shopify to represent the event
  const productData = {
    product: {
      title: eventData.title,
      body_html: eventData.description,
      product_type: "Event",
      status: "active",
      vendor: "Comedy Club",
      metafields: [
        {
          namespace: "event",
          key: "date",
          value: eventData.date,
          type: "date"
        },
        {
          namespace: "event",
          key: "time",
          value: eventData.time,
          type: "string"
        },
        {
          namespace: "event",
          key: "isRecurring",
          value: eventData.isRecurring ? "true" : "false",
          type: "string"
        },
        {
          namespace: "event",
          key: "recurrencePattern",
          value: eventData.recurrencePattern || "",
          type: "string"
        }
      ]
    }
  };

  // Create the product via GraphQL
  const response = await admin.graphql(`
    mutation productCreate($input: ProductInput!) {
      productCreate(input: $input) {
        product {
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
      input: productData.product
    }
  });

  const responseJson = await response.json();
  
  // If there are variants/ticket types, add them
  if (eventData.ticketTypes && eventData.ticketTypes.length > 0) {
    const productId = responseJson.data.productCreate.product.id;
    
    // Create variants for each ticket type
    for (const ticketType of eventData.ticketTypes) {
      await createTicketType(admin, productId, ticketType);
    }
  }

  // For more complex database storage, you could use Prisma or another DB connection here
  // This example focuses on using Shopify's native data structures

  return responseJson.data.productCreate.product;
}

async function createTicketType(admin: any, productId: string, ticketType: TicketType) {
  // Create a variant for this ticket type
  const response = await admin.graphql(`
    mutation productVariantCreate($input: ProductVariantInput!) {
      productVariantCreate(input: $input) {
        productVariant {
          id
          title
          price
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
        productId,
        price: ticketType.price,
        title: ticketType.name,
        inventoryQuantities: {
          availableQuantity: ticketType.quantity,
          locationId: "gid://shopify/Location/YOUR_LOCATION_ID" // You'll need to get your location ID
        },
        inventoryManagement: "SHOPIFY"
      }
    }
  });

  return response.json();
}

export interface Event {
  id: string;
  title: string;
  description: string;
  date: string;
  time: string;
  isRecurring: boolean;
  recurrencePattern?: string;
  ticketTypes: {
    id: string;
    name: string;
    price: string;
    availableQuantity: number;
  }[];
}

export async function getEvents(request: Request, options = {}) {
  const { admin } = await authenticate.admin(request);
  
  // Query products with Event type
  const response = await admin.graphql(`
    query GetEvents($query: String) {
      products(first: 50, query: $query) {
        edges {
          node {
            id
            title
            description
            onlineStoreUrl
            variants(first: 10) {
              edges {
                node {
                  id
                  title
                  price
                  inventoryQuantity
                }
              }
            }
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
      }
    }
  `, {
    variables: {
      query: "product_type:Event"
    }
  });

  const responseJson = await response.json();
  return responseJson.data.products.edges.map(edge => {
    const product = edge.node;
    
    // Extract metafields into a more usable format
    const metafields = {};
    product.metafields.edges.forEach(metaEdge => {
      const meta = metaEdge.node;
      if (!metafields[meta.namespace]) metafields[meta.namespace] = {};
      metafields[meta.namespace][meta.key] = meta.value;
    });
    
    // Extract ticket types from variants
    const ticketTypes = product.variants.edges.map(variantEdge => ({
      id: variantEdge.node.id,
      name: variantEdge.node.title,
      price: variantEdge.node.price,
      availableQuantity: variantEdge.node.inventoryQuantity
    }));
    
    return {
      id: product.id,
      title: product.title,
      description: product.description,
      date: metafields.event?.date,
      time: metafields.event?.time,
      isRecurring: metafields.event?.isRecurring === "true",
      recurrencePattern: metafields.event?.recurrencePattern,
      ticketTypes
    };
  });
}