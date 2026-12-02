import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-8">
      <h1 className="text-3xl font-semibold">Photo Organizer</h1>
      <p className="text-muted-foreground">Frontend is running.</p>
      <Button>Select a folder</Button>
    </main>
  );
}
