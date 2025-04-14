// app/routes/app.events.tsx
import { json } from "@remix-run/node";
import { useLoaderData, useSubmit, useNavigation } from "@remix-run/react";
import { 
  Page, Layout, Card, DataTable, Button, 
  Modal, Form, FormLayout, TextField, Select, DatePicker
} from "@shopify/polaris";
import { useState, useCallback } from "react";
import { authenticate } from "../shopify.server";
import { getEvents, createEvent, Event } from "../models/event.server";

interface LoaderData {
  events: Event[];
}

export const loader = async ({ request }) => {
  await authenticate.admin(request);
  const events = await getEvents(request);
  
  return json<LoaderData>({ events });
};

export async function action({ request }) {
  await authenticate.admin(request);
  
  const formData = await request.formData();
  const action = formData.get("action");
  
  if (action === "create") {
    const eventData = {
      title: formData.get("title"),
      description: formData.get("description"),
      date: formData.get("date"),
      time: formData.get("time"),
      isRecurring: formData.get("isRecurring") === "true",
      recurrencePattern: formData.get("recurrencePattern"),
      ticketTypes: JSON.parse(formData.get("ticketTypes") || "[]")
    };
    
    await createEvent(request, eventData);
  }
  
  return null;
}

interface TicketType {
  name: string;
  price: string;
  quantity: number;
}

export default function EventsAdmin() {
  const { events } = useLoaderData<typeof loader>();
  const submit = useSubmit();
  const navigation = useNavigation();
  const isLoading = navigation.state === "submitting";
  
  const [modalActive, setModalActive] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [ticketTypes, setTicketTypes] = useState<TicketType[]>([
    { name: "General Admission", price: "25.00", quantity: 100 }
  ]);
  
  const handleModalChange = useCallback(() => setModalActive(!modalActive), [modalActive]);
  
  const handleTicketTypeChange = (index: number, field: keyof TicketType, value: string | number) => {
    const newTicketTypes = [...ticketTypes];
    newTicketTypes[index][field] = value as never; // Type assertion to handle the different field types
    setTicketTypes(newTicketTypes);
  };
  
  const addTicketType = () => {
    setTicketTypes([...ticketTypes, { name: "", price: "0.00", quantity: 0 }]);
  };
  
  const handleSubmit = (formData: FormData) => {
    formData.append("ticketTypes", JSON.stringify(ticketTypes));
    formData.append("action", "create");
    formData.append("date", selectedDate.toISOString().split('T')[0]);
    
    submit(formData, { method: "post" });
    setModalActive(false);
  };
  
  const rows = events.map((event) => [
    event.title,
    event.date,
    event.time,
    event.isRecurring ? event.recurrencePattern : "No",
    event.ticketTypes.length.toString(),
    <Button key={event.id} url={`/app/events/${event.id}`}>Manage</Button>
  ]);

  return (
    <Page
      title="Event Management"
      primaryAction={{
        content: "Create Event",
        onAction: handleModalChange,
      }}
    >
      <Layout>
        <Layout.Section>
          <Card padding="0">
            <DataTable
              columnContentTypes={[
                'text',
                'text',
                'text',
                'text',
                'numeric',
                'text',
              ]}
              headings={[
                'Event Name',
                'Date',
                'Time',
                'Recurring',
                'Ticket Types',
                'Actions',
              ]}
              rows={rows}
              emptyState={
                <div style={{ padding: "100px 0", textAlign: "center" }}>
                  <p>No events yet. Create your first event to get started.</p>
                </div>
              }
            />
          </Card>
        </Layout.Section>
      </Layout>

      <Modal
        open={modalActive}
        onClose={handleModalChange}
        title="Create New Event"
        primaryAction={{
          content: "Create Event",
          onAction: () => {
            const form = document.getElementById("create-event-form");
            if (form) form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
          },
          loading: isLoading,
        }}
        secondaryActions={[
          {
            content: "Cancel",
            onAction: handleModalChange,
          },
        ]}
      >
        <Modal.Section>
          <Form id="create-event-form" onSubmit={handleSubmit}>
            <FormLayout>
              <TextField
                label="Event Title"
                name="title"
                type="text"
                autoComplete="off"
                required
              />
              
              <TextField
                label="Description"
                name="description"
                multiline={4}
                autoComplete="off"
              />
              
              <DatePicker
                month={selectedDate.getMonth()}
                year={selectedDate.getFullYear()}
                onChange={({start}) => {
                  if (start) setSelectedDate(start);
                }}
                selected={{
                  start: selectedDate,
                  end: selectedDate
                }}
                onMonthChange={(month, year) => {
                  setSelectedDate(new Date(year, month, 1));
                }}
              />
              
              <TextField
                label="Time"
                name="time"
                type="time"
                autoComplete="off"
                required
              />
              
              <Select
                label="Recurring Event"
                options={[
                  {label: 'No', value: 'false'},
                  {label: 'Yes', value: 'true'},
                ]}
                name="isRecurring"
                onChange={() => {}}
              />
              
              <Select
                label="Recurrence Pattern"
                options={[
                  {label: 'None', value: 'none'},
                  {label: 'Weekly', value: 'weekly'},
                  {label: 'Monthly', value: 'monthly'},
                ]}
                name="recurrencePattern"
              />
              
              <Card title="Ticket Types">
                {ticketTypes.map((ticket, index) => (
                  <Card.Section key={index}>
                    <FormLayout>
                      <TextField
                        label="Ticket Name"
                        value={ticket.name}
                        onChange={(value) => handleTicketTypeChange(index, 'name', value)}
                        autoComplete="off"
                      />
                      
                      <TextField
                        label="Price"
                        type="number"
                        prefix="$"
                        value={ticket.price}
                        onChange={(value) => handleTicketTypeChange(index, 'price', value)}
                        autoComplete="off"
                      />
                      
                      <TextField
                        label="Quantity Available"
                        type="number"
                        value={ticket.quantity.toString()}
                        onChange={(value) => handleTicketTypeChange(index, 'quantity', parseInt(value, 10))}
                        autoComplete="off"
                      />
                    </FormLayout>
                  </Card.Section>
                ))}
                
                <Card.Section>
                  <Button onClick={addTicketType}>Add Ticket Type</Button>
                </Card.Section>
              </Card>
            </FormLayout>
          </Form>
        </Modal.Section>
      </Modal>
    </Page>
  );
}