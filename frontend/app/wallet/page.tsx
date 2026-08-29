import { redirect } from "next/navigation";

/** The wallet home lives on /profile — send /wallet there. */
export default function WalletIndexPage() {
  redirect("/profile");
}
