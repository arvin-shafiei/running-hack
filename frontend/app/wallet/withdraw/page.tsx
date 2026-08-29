"use client";

/** Dedicated withdraw route — the same flow as the profile modal. */

import { useRouter } from "next/navigation";
import { useSession } from "@/lib/auth";
import { WalletFlowShell } from "@/components/wallet/WalletFlowShell";
import { WithdrawForm } from "@/components/wallet/WithdrawForm";

export default function WalletWithdrawPage() {
  const router = useRouter();
  const { updateUser } = useSession();

  return (
    <WalletFlowShell
      title="Withdraw coins"
      description="Cash coins back out as play money."
    >
      {(user) => (
        <WithdrawForm
          balancePence={user.walletPence}
          onCancel={() => router.push("/profile")}
          onSuccess={(result) => {
            updateUser({ walletPence: result.user.walletPence });
            router.push("/profile");
          }}
        />
      )}
    </WalletFlowShell>
  );
}
