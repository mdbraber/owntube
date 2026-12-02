import { z } from "zod";
import { getDeArrowBranding } from "@/server/dearrow/service";
import { protectedProcedure, router } from "@/server/trpc/init";

/** Ids per `dearrow.branding` request (the client batches to this). */
export const DEARROW_BATCH_MAX = 100;

const brandingInputSchema = z.object({
  videoIds: z
    .array(z.string().regex(/^[\w-]{11}$/))
    .min(1)
    .max(DEARROW_BATCH_MAX),
});

export const dearrowRouter = router({
  /**
   * Community titles (and thumbnail frame times) for a page of videos, keyed
   * by id; videos without one are left out. Looked up by hash prefix and
   * cached in memory, see @/server/dearrow/service.
   */
  branding: protectedProcedure
    .input(brandingInputSchema)
    .query(({ input }) => getDeArrowBranding(input.videoIds)),
});
