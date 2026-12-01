import { redirect } from "next/navigation";

/** Moods & genres live on Explore now. */
export default function MusicMoodsPage() {
  redirect("/music/explore");
}
