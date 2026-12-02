"use client";

import type { KidsAge } from "@owntube/contracts/model";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { enterKidsMode } from "@/app/kids/actions";
import { AppServerCard } from "@/components/app-server-card";
import { KidsShell } from "@/components/kids/kids-shell";
import {
  KIDS_COUNTRIES,
  KIDS_LANGUAGES,
  type KidsCountry,
  type KidsLanguage,
} from "@/lib/kids-locale";
import { trpc } from "@/trpc/react";

const AGES: Array<{ value: KidsAge; title: string; detail: string }> = [
  {
    value: "preschool",
    title: "Preschool",
    detail: "4 and under: songs, learning, play.",
  },
  {
    value: "younger",
    title: "Younger",
    detail: "5–8: also cartoons, crafts and more to explore.",
  },
  {
    value: "older",
    title: "Older",
    detail: "9–12: also music, gaming and more.",
  },
];

/**
 * Setting up Kids mode: the parent PIN (which leaves Kids mode and blocks
 * channels), YouTube Kids' age level, search, and blocked channels. Then
 * "Start Kids mode" locks this browser.
 */
export function KidsParentClient() {
  const router = useRouter();
  const utils = trpc.useUtils();
  const settings = trpc.kidsParent.get.useQuery();
  const update = trpc.kidsParent.update.useMutation({
    onSuccess: (next) => {
      utils.kidsParent.get.setData(undefined, next);
      void utils.kids.invalidate();
    },
  });
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [pinNote, setPinNote] = useState<string | null>(null);
  const [lockError, setLockError] = useState<string | null>(null);
  const s = settings.data;

  const savePin = () => {
    if (!/^\d{4}$/.test(pin)) return setPinNote("Use four digits.");
    if (pin !== pin2) return setPinNote("The two PINs differ.");
    update.mutate(
      { pin },
      {
        onSuccess: () => {
          setPin("");
          setPin2("");
          setPinNote("PIN saved.");
        },
        onError: () => setPinNote("Couldn't save the PIN."),
      },
    );
  };

  const start = async () => {
    setLockError(null);
    const result = await enterKidsMode();
    if (!result.ok) return setLockError(result.error);
    await utils.kids.invalidate();
    router.push("/kids");
    router.refresh();
  };

  return (
    <KidsShell>
      <div className="mx-auto max-w-2xl space-y-6">
        <h1 className="font-black text-3xl text-slate-900">Parent settings</h1>
        {!s ? (
          <Card>Loading…</Card>
        ) : (
          <>
            <Card>
              <h2 className="font-black text-slate-900 text-xl">
                {s.hasPin ? "Change the parent PIN" : "Choose a parent PIN"}
              </h2>
              <p className="mt-1 font-semibold text-slate-600 text-sm">
                Four digits. It leaves Kids mode and blocks channels. Signing in
                with your password also leaves Kids mode.
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <PinInput value={pin} onChange={setPin} label="New PIN" />
                <PinInput value={pin2} onChange={setPin2} label="Again" />
                <button
                  type="button"
                  onClick={savePin}
                  disabled={update.isPending}
                  className="h-12 rounded-full bg-slate-900 px-6 font-black text-white disabled:opacity-60"
                >
                  Save PIN
                </button>
              </div>
              {pinNote ? (
                <p className="mt-2 font-bold text-slate-700 text-sm">
                  {pinNote}
                </p>
              ) : null}
            </Card>

            <Card>
              <h2 className="font-black text-slate-900 text-xl">Age</h2>
              <p className="mt-1 font-semibold text-slate-600 text-sm">
                YouTube Kids picks its videos for this age.
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                {AGES.map((a) => (
                  <button
                    key={a.value}
                    type="button"
                    aria-pressed={s.age === a.value}
                    onClick={() => update.mutate({ age: a.value })}
                    className={`rounded-3xl border-4 p-4 text-left transition ${s.age === a.value ? "border-[var(--kids-accent)] bg-white" : "border-transparent bg-slate-100 hover:bg-slate-200"}`}
                  >
                    <span className="block font-black text-slate-900">
                      {a.title}
                    </span>
                    <span className="mt-1 block font-semibold text-slate-600 text-xs">
                      {a.detail}
                    </span>
                  </button>
                ))}
              </div>
            </Card>

            <Card>
              <h2 className="font-black text-slate-900 text-xl">
                Language and country
              </h2>
              <p className="mt-1 font-semibold text-slate-600 text-sm">
                YouTube Kids picks its videos, and names its categories, for
                this language and country. Automatic: English, and the country
                YouTube sees this server in.
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <LocaleSelect
                  label="Language"
                  value={s.language}
                  options={KIDS_LANGUAGES}
                  onChange={(language) =>
                    update.mutate({ language: language as KidsLanguage | null })
                  }
                />
                <LocaleSelect
                  label="Country"
                  value={s.country}
                  options={KIDS_COUNTRIES}
                  onChange={(country) =>
                    update.mutate({ country: country as KidsCountry | null })
                  }
                />
              </div>
            </Card>

            <Card>
              <label className="flex items-center justify-between gap-4">
                <span>
                  <span className="block font-black text-slate-900 text-xl">
                    Search
                  </span>
                  <span className="mt-1 block font-semibold text-slate-600 text-sm">
                    Off: only the home screen&apos;s videos, their channels and
                    what YouTube Kids suggests next.
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={s.searchEnabled}
                  onChange={(e) =>
                    update.mutate({ searchEnabled: e.target.checked })
                  }
                  className="h-7 w-7 shrink-0 accent-[var(--kids-accent)]"
                />
              </label>
            </Card>

            <Card>
              <h2 className="font-black text-slate-900 text-xl">
                Blocked channels
              </h2>
              {s.blockedChannels.length === 0 ? (
                <p className="mt-1 font-semibold text-slate-600 text-sm">
                  None. Block a channel from under one of its videos in Kids
                  mode.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-200">
                  {s.blockedChannels.map((c) => (
                    <li
                      key={c.channelId}
                      className="flex items-center justify-between gap-3 py-2"
                    >
                      <span className="font-bold text-slate-900">{c.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          update.mutate({
                            blockedChannels: s.blockedChannels.filter(
                              (b) => b.channelId !== c.channelId,
                            ),
                          })
                        }
                        className="rounded-full bg-slate-100 px-4 py-1.5 font-bold text-sm hover:bg-slate-200"
                      >
                        Unblock
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <AppServerCard className="bg-white/85 text-slate-900" />

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={start}
                disabled={!s.hasPin}
                className="h-14 rounded-full bg-[var(--kids-accent)] px-8 font-black text-lg text-white shadow-[0_5px_0_rgb(0_0_0/0.15)] disabled:opacity-50"
              >
                Start Kids mode
              </button>
              <Link href="/kids" className="font-bold text-slate-700 underline">
                Just look around
              </Link>
              {!s.hasPin ? (
                <span className="font-semibold text-slate-600 text-sm">
                  Choose a PIN first.
                </span>
              ) : null}
              {lockError ? (
                <span className="font-bold text-red-600 text-sm">
                  {lockError}
                </span>
              ) : null}
            </div>
          </>
        )}
      </div>
    </KidsShell>
  );
}

function LocaleSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string | null;
  options: ReadonlyArray<{ code: string; name: string }>;
  onChange: (code: string | null) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 block font-bold text-slate-700 text-sm">
        {label}
      </span>
      <select
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || null)}
        className="h-12 w-full rounded-2xl border-2 border-slate-200 bg-white px-4 font-bold text-slate-900 outline-none focus:border-[var(--kids-accent)]"
      >
        <option value="">Automatic</option>
        {options.map((o) => (
          <option key={o.code} value={o.code}>
            {o.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function Card({ children }: { children: ReactNode }) {
  return (
    <section className="rounded-[32px] border-4 border-white bg-white/85 p-6 shadow-[0_6px_0_rgb(0_0_0/0.08)]">
      {children}
    </section>
  );
}

function PinInput({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
}) {
  return (
    <input
      type="password"
      inputMode="numeric"
      autoComplete="off"
      maxLength={4}
      placeholder={label}
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 4))}
      className="h-12 w-28 rounded-full border-2 border-slate-200 bg-white px-4 text-center font-black text-lg tracking-[0.4em] outline-none placeholder:font-bold placeholder:text-base placeholder:tracking-normal focus:border-[var(--kids-accent)]"
    />
  );
}
