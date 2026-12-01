"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { KidsPinDialog } from "@/components/kids/kids-pin-dialog";
import { trpc } from "@/trpc/react";

/** A parent blocks this video's channel from Kids mode, with the PIN. */
export function KidsBlockButton({
  channelId,
  channelName,
}: {
  channelId: string;
  channelName: string;
}) {
  const router = useRouter();
  const utils = trpc.useUtils();
  const [asking, setAsking] = useState(false);
  const block = trpc.kids.blockChannel.useMutation();

  const submit = useCallback(
    async (pin: string) => {
      try {
        await block.mutateAsync({ channelId, name: channelName, pin });
      } catch (e) {
        return e instanceof Error ? e.message : "Wrong PIN.";
      }
      setAsking(false);
      await utils.kids.invalidate();
      router.push("/kids");
      return null;
    },
    [block, channelId, channelName, router, utils],
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="rounded-full bg-white/80 px-4 py-2 font-bold text-slate-600 text-sm hover:bg-white"
      >
        Block this channel
      </button>
      {asking ? (
        <KidsPinDialog
          title="Block this channel?"
          subtitle={`Parents: enter your PIN to hide ${channelName} from Kids mode.`}
          onSubmit={submit}
          onClose={() => setAsking(false)}
        />
      ) : null}
    </>
  );
}
