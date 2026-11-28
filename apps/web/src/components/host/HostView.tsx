"use client";

import * as React from "react";
import { HostTelemetry } from "@/components/host/HostTelemetry";
import { SdkQuickstart } from "@/components/host/SdkQuickstart";

export function HostView() {
  return (
    <div className="space-y-6 pb-8 lg:grid lg:grid-cols-12 lg:items-start lg:gap-5 lg:space-y-0 lg:pb-0">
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
