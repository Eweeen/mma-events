import { getEventSchedule } from "@/lib/event";
import EventsContent from "@/components/EventsContent";

export default async function Home() {
  const { upcoming, past } = await getEventSchedule();

  return <EventsContent events={upcoming} pastEvents={past} />;
}
