"use client";

/** Dedicated deposit route — the same mock-card flow as the profile modal. */

import { useRouter } from "next/navigation";
import { useSession } from "@/lib/auth";
import { WalletFlowShell } from "@/components/wallet/WalletFlowShell";
import { DepositForm } from "@/components/wallet/DepositForm";

export default function WalletDepositPage() {
  const router = useRouter();
  const { updateUser } = useSession();

  return (
    <WalletFlowShell
      title="Add coins"
      description="Top up your wallet with a mock card. No real money is charged."
    >
      {() => (
        <DepositForm
          submitLabel="Deposit"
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
