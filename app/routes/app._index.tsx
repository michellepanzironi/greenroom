import { useEffect, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "@remix-run/node";
import { json } from "@remix-run/node";
import { useLoaderData, useNavigate } from "@remix-run/react";
import {
  Page,
  Layout,
  Text,
  Card,
  Button,
  BlockStack,
  InlineStack,
  Badge,
  Box,
  ResourceList,
  ResourceItem,
  Thumbnail,
  SkeletonBodyText,
  EmptyState,
  Link
} from "@shopify/polaris";
import { TitleBar } from "@shopify/app-bridge-react";
import { authenticate } from "../shopify.server";
import { getEvents } from "../models/event.server";

// In your app._index.tsx (or whichever file is causing the issue)
// At the top, add console logs to check all your imports:

console.log('Checking imports:');
console.log('Polaris components:', { Page, Layout, Text, Card }); // Add all components you're using
console.log('Custom components/hooks:', { /* list your custom components here */ });


export const loader = async ({ request }: LoaderFunctionArgs) => {
  await authenticate.admin(request);
  
  // Get today's date in YYYY-MM-DD format
  const today = new Date().toISOString().split('T')[0];
  
  // Fetch all events
  const events = await getEvents(request);
  
  // Filter for today's events
  const todaysEvents = events.filter(event => event.date === today);
  
  // Calculate basic stats
  const totalEvents = events.length;
  const upcomingEvents = events.filter(event => event.date >= today).length;
  
  return json({ 
    todaysEvents,
    totalEvents,
    upcomingEvents
  });
};

export default function Index() {
  const { todaysEvents, totalEvents, upcomingEvents } = useLoaderData<typeof loader>();
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);

  return (
    <Page>
      <TitleBar title="Comedy Club Ticketing" />
      <BlockStack gap="500">
        <Layout>
          <Layout.Section>
            <Card>
              <BlockStack gap="500">
                <BlockStack gap="200">
                  <Text as="h2" variant="headingMd">
                    Greenroom Dashboard
                  </Text>
                  <Text variant="bodyMd" as="p">
                    Manage comedy events, tickets, and check-ins all in one place.
                  </Text>
                </BlockStack>

                <InlineStack gap="500" wrap={false}>
                  <Button 
                    primary 
                    onClick={() => navigate("/app/events")}
                  >
                    Manage Events
                  </Button>
                  {todaysEvents.length > 0 && (
                    <Button 
                      onClick={() => navigate(`/app/check-in/${todaysEvents[0].id}`)} 
                      tone="success"
                    >
                      Door Check-in
                    </Button>
                  )}
                </InlineStack>
              </BlockStack>
            </Card>
          </Layout.Section>

          <Layout.Section>
            <BlockStack gap="500">
              <Card>
                <Card.Header title="Today's Shows" />
                <Card.Section>
                  {isLoading ? (
                    <SkeletonBodyText lines={3} />
                  ) : todaysEvents.length === 0 ? (
                    <EmptyState
                      heading="No shows scheduled for today"
                      image=""
                    >
                      <p>Schedule a show or create a repeating event to fill your calendar.</p>
                    </EmptyState>
                  ) : (
                    <ResourceList
                      resourceName={{ singular: 'show', plural: 'shows' }}
                      items={todaysEvents}
                      renderItem={(event) => {
                        const { id, title, time, ticketTypes } = event;
                        
                        // Calculate total tickets sold
                        const totalCapacity = ticketTypes.reduce((sum, type) => sum + type.availableQuantity, 0);
                        const ticketsSold = ticketTypes.reduce((sum, type) => sum + (type.availableQuantity - type.availableQuantity), 0);
                        const percentageSold = totalCapacity > 0 ? Math.round((ticketsSold / totalCapacity) * 100) : 0;
                        
                        // Determine badge color based on sales
                        let badgeStatus: "info" | "success" | "attention" | "warning" | "critical" | undefined = "info";
                        if (percentageSold >= 90) badgeStatus = "success";
                        else if (percentageSold >= 70) badgeStatus = "attention";
                        else if (percentageSold >= 50) badgeStatus = "warning";
                        
                        return (
                          <ResourceItem
                            id={id}
                            onClick={() => navigate(`/app/events/${id}`)}
                            accessibilityLabel={`View details for ${title}`}
                            shortcutActions={[
                              {
                                content: 'Check-in',
                                onClick: () => navigate(`/app/check-in/${id}`)
                              }
                            ]}
                          >
                            <InlineStack align="space-between">
                              <BlockStack gap="100">
                                <Text variant="headingMd" as="h3">{title}</Text>
                                <Text variant="bodyMd" as="p">Time: {time}</Text>
                              </BlockStack>
                              <InlineStack gap="200">
                                <Badge status={badgeStatus}>{percentageSold}% Sold</Badge>
                                <Text variant="bodyMd">{ticketsSold} / {totalCapacity} tickets</Text>
                              </InlineStack>
                            </InlineStack>
                          </ResourceItem>
                        );
                      }}
                    />
                  )}
                </Card.Section>
              </Card>
            </BlockStack>
          </Layout.Section>

          <Layout.Section variant="oneThird">
            <BlockStack gap="500">
              <Card>
                <Card.Header title="Event Stats" />
                <Card.Section>
                  <BlockStack gap="400">
                    <InlineStack gap="300" align="space-between">
                      <Text as="span" variant="bodyMd">Total Events</Text>
                      <Text as="span" variant="headingMd">{totalEvents}</Text>
                    </InlineStack>
                    
                    <InlineStack gap="300" align="space-between">
                      <Text as="span" variant="bodyMd">Upcoming Shows</Text>
                      <Text as="span" variant="headingMd">{upcomingEvents}</Text>
                    </InlineStack>
                    
                    <InlineStack gap="300" align="space-between">
                      <Text as="span" variant="bodyMd">Today's Shows</Text>
                      <Text as="span" variant="headingMd">{todaysEvents.length}</Text>
                    </InlineStack>
                  </BlockStack>
                </Card.Section>
              </Card>

              <Card>
                <Card.Header title="Quick Actions" />
                <Card.Section>
                  <BlockStack gap="300">
                    <Button 
                      onClick={() => navigate("/app/events/new")} 
                      fullWidth
                    >
                      Create New Event
                    </Button>
                    
                    <Button 
                      onClick={() => navigate("/app/events")} 
                      fullWidth
                    >
                      View All Events
                    </Button>
                    
                    {todaysEvents.length > 0 && (
                      <Button 
                        onClick={() => navigate(`/app/check-in/${todaysEvents[0].id}`)} 
                        fullWidth
                      >
                        Today's Door List
                      </Button>
                    )}
                  </BlockStack>
                </Card.Section>
              </Card>
            </BlockStack>
          </Layout.Section>
        </Layout>
      </BlockStack>
    </Page>
  );
}