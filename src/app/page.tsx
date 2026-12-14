import SmartLifeApp from "@/components/SmartLifeApp";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const initialUser = await getCurrentUser();
  return <SmartLifeApp initialUser={initialUser} />;
}
