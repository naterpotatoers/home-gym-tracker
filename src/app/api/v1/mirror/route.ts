import { apiRead } from "@/lib/api/handler";
import { loadMirrorSource } from "@/lib/db/mirror-source";
import { mirrorBoard } from "@/lib/mirror";
import { localTodayIso } from "@/lib/periods";
import { parseMirrorQuery } from "@/lib/api-bodies";

/** Today's running sessions for the wall mirror, which polls this. `?test=1`
 *  includes the e2e suite's throwaway people. */
export const GET = apiRead(async (_params, request) => {
  const { includeTest } = parseMirrorQuery(new URL(request.url).searchParams);
  const today = localTodayIso();
  return mirrorBoard(await loadMirrorSource(today), today, { includeTest });
});
