// app/routes/app.check-in.$eventId.tsx
import { json } from "@remix-run/node";
import { useLoaderData, useSubmit, useActionData, Form } from "@remix-run/react";
import { useState } from "react";
import { 
  Page, Layout, Card, TextField, Button, 
  ResourceList, ResourceItem, Avatar, Banner, 
  Modal, TextContainer
} from "@shopify/polaris";
import { authenticate } from "../shopify.server";

interface Ticket {
  id: string;
  orderName: string;
  orderCreatedAt: string;
  ticketType: string;
  customerName: string;
  email: string;
  phone: string;
  checkedIn: boolean;
  timestamp: string | null;
}

interface LoaderData {
  event: {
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
    }
  };
  tickets: Ticket[];
}

interface ActionData {
  success?: boolean;
  message?: string;
  errors?: Array<{
    field: string;
    message: string;
  }>;
}

// Fetch event details and tickets
export async function loader({ request, params }) {
  const { admin } = await authenticate.admin(request);
  const { eventId } = params;
  
  // Get event details
  const eventResponse = await admin.graphql(`
    query GetEvent($id: ID!) {
      product(id: $id) {
        id
        title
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
      id: eventId,
    }
  });
  
  const eventJson = await eventResponse.json();
  const event = eventJson.data.product;
  
  // Get all orders for this event (tickets)
  const ordersResponse = await admin.graphql(`
    query GetEventOrders($query: String) {
      orders(first: 50, query: $query) {
        edges {
          node {
            id
            name
            createdAt
            customer {
              id
              firstName
              lastName
              email
              phone
            }
            lineItems(first: 10) {
              edges {
                node {
                  id
                  name
                  quantity
                  variant {
                    id
                    product {
                      id
                    }
                  }
                  customAttributes {
                    key
                    value
                  }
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
      query: `product_id:${eventId} AND financial_status:paid`,
    }
  });
  
  const ordersJson = await ordersResponse.json();
  
  // Process orders to extract tickets
  const orders = ordersJson.data.orders.edges.map(edge => edge.node);
  const tickets: Ticket[] = [];
  
  orders.forEach(order => {
    const customer = order.customer;
    
    // Get check-in status from order metafields
    const checkedInMetafield = order.metafields.edges.find(
      edge => edge.node.namespace === "check_in" && edge.node.key === "checked_in"
    );
    const checkedIn = checkedInMetafield ? checkedInMetafield.node.value === "true" : false;
    
    // Get timestamp if checked in
    const timestampMetafield = order.metafields.edges.find(
      edge => edge.node.namespace === "check_in" && edge.node.key === "timestamp"
    );
    const timestamp = timestampMetafield ? timestampMetafield.node.value : null;
    
    // Process each line item (ticket)
    order.lineItems.edges.forEach(lineItem => {
      const item = lineItem.node;
      
      // Skip items not from this event
      if (item.variant?.product?.id !== eventId) return;
      
      // Create a ticket for each quantity
      for (let i = 0; i < item.quantity; i++) {
        tickets.push({
          id: `${order.id}-${item.id}-${i}`,
          orderName: order.name,
          orderCreatedAt: order.createdAt,
          ticketType: item.name,
          customerName: `${customer?.firstName || ''} ${customer?.lastName || ''}`.trim(),
          email: customer?.email || '',
          phone: customer?.phone || '',
          checkedIn,
          timestamp
        });
      }
    });
  });
  
  return json<LoaderData>({
    event,
    tickets,
  });
}

// Handle check-in actions
export async function action({ request, params }) {
  const { admin } = await authenticate.admin(request);
  const { eventId } = params;
  const formData = await request.formData();
  
  const action = formData.get("action");
  const orderId = formData.get("orderId");
  
  if (action === "check-in") {
    // Update order metafield to mark as checked in
    const response = await admin.graphql(`
      mutation metafieldsSet($metafields: [MetafieldsSetInput!]!) {
        metafieldsSet(metafields: $metafields) {
          metafields {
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
        metafields: [
          {
            ownerId: orderId,
            namespace: "check_in",
            key: "checked_in",
            value: "true",
            type: "string"
          },
          {
            ownerId: orderId,
            namespace: "check_in",
            key: "timestamp",
            value: new Date().toISOString(),
            type: "string"
          }
        ]
      }
    });
    
    const responseJson = await response.json();
    
    if (responseJson.data.metafieldsSet.userErrors.length > 0) {
      return json<ActionData>({
        success: false,
        errors: responseJson.data.metafieldsSet.userErrors
      });
    }
    
    return json<ActionData>({
      success: true,
      message: "Check-in successful"
    });
  }
  
  return null;
}

export default function CheckIn() {
  const { event, tickets } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const submit = useSubmit();
  
  const [searchTerm, setSearchTerm] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  
  const filteredTickets = tickets.filter(ticket => {
    const searchLower = searchTerm.toLowerCase();
    return (
      ticket.customerName.toLowerCase().includes(searchLower) ||
      ticket.orderName.toLowerCase().includes(searchLower) ||
      ticket.email.toLowerCase().includes(searchLower)
    );
  });
  
  const handleCheckIn = (ticket: Ticket) => {
    setSelectedTicket(ticket);
    setShowModal(true);
  };
  
  const confirmCheckIn = () => {
    if (!selectedTicket) return;
    
    const formData = new FormData();
    formData.append("action", "check-in");
    formData.append("orderId", selectedTicket.id.split("-")[0]); // Extract order ID
    
    submit(formData, { method: "post" });
    setShowModal(false);
  };
  
  return (
    <Page
      title={`Check-In: ${event.title}`}
      subtitle={`Manage attendees for this event`}
      backAction={{ content: "Back to Events", url: "/app/events" }}
    >
      <Layout>
        <Layout.Section>
          {actionData?.success && (
            <Banner
              title="Check-in successful"
              status="success"
              onDismiss={() => {}}
            />
          )}
          
          {actionData?.success === false && (
            <Banner
              title="Error during check-in"
              status="critical"
              onDismiss={() => {}}
            >
              <p>There was a problem checking in this attendee. Please try again.</p>
            </Banner>
          )}
        </Layout.Section>
        
        <Layout.Section>
          <Card title="Find Attendee">
            <Card.Section>
              <TextField
                label=""
                value={searchTerm}
                onChange={setSearchTerm}
                placeholder="Search by name, order number, or email"
                clearButton
                onClearButtonClick={() => setSearchTerm("")}
              />
            </Card.Section>
          </Card>
        </Layout.Section>
        
        <Layout.Section>
          <Card title={`Attendees (${tickets.length} total)`}>
            <ResourceList
              resourceName={{ singular: 'ticket', plural: 'tickets' }}
              items={filteredTickets}
              renderItem={(ticket) => {
                const shortcutActions = ticket.checkedIn ? [] : [
                  {
                    content: 'Check In',
                    onAction: () => handleCheckIn(ticket)
                  }
                ];
                
                return (
                  <ResourceItem
                    id={ticket.id}
                    accessibilityLabel={`Ticket for ${ticket.customerName}`}
                    shortcutActions={shortcutActions}
                  >
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                      <Avatar size="medium" initials={ticket.customerName.charAt(0)} />
                      <div style={{ marginLeft: '1rem', flexGrow: 1 }}>
                        <h3 style={{ fontWeight: 'bold' }}>{ticket.customerName}</h3>
                        <div>{ticket.ticketType} • Order {ticket.orderName}</div>
                        <div style={{ fontSize: '0.85rem', color: '#637381' }}>{ticket.email}</div>
                      </div>
                      {ticket.checkedIn && (
                        <div style={{ 
                          backgroundColor: '#E3F1DF', 
                          color: '#108043', 
                          padding: '0.25rem 0.5rem', 
                          borderRadius: '3px',
                          fontSize: '0.85rem',
                          fontWeight: 'bold'
                        }}>
                          Checked In
                        </div>
                      )}
                    </div>
                  </ResourceItem>
                );
              }}
            />
          </Card>
        </Layout.Section>
      </Layout>
      
      <Modal
        open={showModal}
        onClose={() => setShowModal(false)}
        title="Confirm Check-In"
        primaryAction={{
          content: "Check In",
          onAction: confirmCheckIn
        }}
        secondaryActions={[
          {
            content: "Cancel",
            onAction: () => setShowModal(false)
          }
        ]}
      >
        <Modal.Section>
          {selectedTicket && (
            <TextContainer>
              <p>Are you sure you want to check in:</p>
              <p><strong>Name:</strong> {selectedTicket.customerName}</p>
              <p><strong>Order:</strong> {selectedTicket.orderName}</p>
              <p><strong>Ticket:</strong> {selectedTicket.ticketType}</p>
              <p><strong>Email:</strong> {selectedTicket.email}</p>
            </TextContainer>
          )}
        </Modal.Section>
      </Modal>
    </Page>
  );
}