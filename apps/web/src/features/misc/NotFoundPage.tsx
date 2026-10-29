import { Link } from "react-router-dom";
import { Video, Home, ArrowLeft } from "lucide-react";
import { Button } from "../../components/ui/button.js";

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-950 p-4 text-center">
      <div className="max-w-md space-y-5">
        <div className="flex h-16 w-16 mx-auto items-center justify-center rounded-2xl bg-zinc-900 border border-zinc-800 text-red-500 shadow-xl">
          <Video className="h-8 w-8" />
        </div>

        <div className="space-y-2">
          <h1 className="text-4xl font-extrabold tracking-tight text-white">404</h1>
          <h2 className="text-lg font-semibold text-zinc-300">Page Not Found</h2>
          <p className="text-xs text-zinc-500">
            The screen or resource you are looking for does not exist or may have been deleted.
          </p>
        </div>

        <div className="flex justify-center gap-3 pt-2">
          <Link to="/dashboard">
            <Button size="sm" className="bg-red-600 hover:bg-red-700 text-white gap-2">
              <Home className="h-4 w-4" />
              <span>Go to Dashboard</span>
            </Button>
          </Link>
          <Button size="sm" variant="outline" onClick={() => window.history.back()} className="gap-2">
            <ArrowLeft className="h-4 w-4" />
            <span>Go Back</span>
          </Button>
        </div>
      </div>
    </div>
  );
}

