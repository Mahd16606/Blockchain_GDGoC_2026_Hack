"use client";

import * as React from "react";
import { HostTelemetry } from "@/components/host/HostTelemetry";
import { SdkQuickstart } from "@/components/host/SdkQuickstart";

export function HostView() {
  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
      {/* Left Pane (~60%): Live Host Telemetry & GPU Fleet */}
      <div className="lg:col-span-7">
        <HostTelemetry />
      </div>

      {/* Right Pane (~40%): Track 02 @compute402/sdk Quickstart */}
      <div className="lg:col-span-5">
        <SdkQuickstart />
      </div>
    </div>
  );
}
