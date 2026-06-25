"use client";

import { Card, CardContent } from "@/components/ui/card";
import { MessageSquare, Lock } from "lucide-react";

export function SmsProviderManager() {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <MessageSquare size={16} className="text-primary" />
            <span className="text-xs font-bold text-primary tracking-wider">SMS Provider</span>
          </div>
          <h2 className="text-xl font-extrabold text-gray-900">Transactional SMS</h2>
          <p className="text-sm text-text-secondary mt-0.5">
            Configure global SMS delivery for shift reminders and urgent alerts.
          </p>
        </div>
      </div>

      {/* Locked State */}
      <Card className="border-dashed border-2 border-gray-200 bg-gray-50/50">
        <CardContent className="flex flex-col items-center justify-center py-16 text-center">
          <div className="h-16 w-16 rounded-full bg-gray-100 flex items-center justify-center mb-4">
            <Lock className="text-gray-400" size={32} />
          </div>
          <h3 className="text-lg font-bold text-gray-900 mb-1">Feature Locked</h3>
          <p className="text-sm text-text-secondary max-w-sm">
            SMS integrations are currently disabled. Native support for SMS dispatch and phone verification is an upcoming feature.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
