import Image from "next/image";
import BackendStatus from "@/components/BackendStatus";

// Step 1 placeholder: proves the app runs and shows the API configuration.
// The real map + chat layout replaces this in step 2.
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
      <Image src="/dalila-mascot.png" alt="Dalila" width={120} height={120} priority />
      <h1 className="text-3xl font-semibold">Dalila 2.0</h1>
      <p className="text-zinc-500">Assistante AFI · terrains industriels</p>
      <BackendStatus />
    </main>
  );
}
