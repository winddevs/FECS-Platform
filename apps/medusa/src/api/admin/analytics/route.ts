import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { Modules } from "@medusajs/framework/utils";

type AnalyticsService = {
  track: (data: {
    event: string;
    actor_id?: string;
    properties?: Record<string, unknown>;
  }) => Promise<void>;
  getProvider?: () => unknown;
};

export const GET = async (req: MedusaRequest, res: MedusaResponse) => {
  try {
    const analyticsModuleService = req.scope.resolve(
      Modules.ANALYTICS
    ) as unknown as AnalyticsService;

    // The analytics module exposes the configured provider, not a list.
    const provider = analyticsModuleService.getProvider?.();
    const providers = provider
      ? [{ id: "analytics", name: "Analytics provider", enabled: true }]
      : [];

    res.status(200).json({
      success: true,
      providers,
      message: "Analytics configuration retrieved successfully",
    });
  } catch (error) {
    console.error("Analytics configuration error:", error);
    res.status(500).json({
      error: "Failed to retrieve analytics configuration",
    });
  }
};

export const POST = async (req: MedusaRequest, res: MedusaResponse) => {
  const body = req.body as {
    event?: string;
    actor_id?: string;
    properties?: Record<string, unknown>;
  } | null;
  const event = body?.event;

  if (!event) {
    res.status(400).json({ error: "Event is required" });
    return;
  }

  try {
    const analyticsModuleService = req.scope.resolve(
      Modules.ANALYTICS
    ) as unknown as AnalyticsService;

    await analyticsModuleService.track({
      event,
      actor_id: body?.actor_id,
      properties: body?.properties,
    });

    res.status(200).json({
      success: true,
      message: `Event ${event} tracked successfully`,
    });
  } catch (error) {
    console.error("Analytics tracking error:", error);
    res.status(500).json({
      error: "Failed to track analytics event",
    });
  }
};
