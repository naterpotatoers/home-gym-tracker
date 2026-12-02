import { clientList } from "@/lib/api-model";
import { apiRead } from "@/lib/api/handler";
import { loadGymData } from "@/lib/db/snapshot";

export const GET = apiRead(async () => clientList(await loadGymData()));
