function readWhatsAppConfiguration() {
  const configuration = {
    accessToken: process.env.WHATSAPP_ACCESS_TOKEN?.trim() || "",
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || "",
    recipient: (process.env.WHATSAPP_ADMIN_PHONE || "243821371765").replace(/\D/g, ""),
    templateName: process.env.WHATSAPP_TEMPLATE_NAME?.trim() || "",
    templateLanguage: process.env.WHATSAPP_TEMPLATE_LANGUAGE?.trim() || "",
    apiVersion: process.env.WHATSAPP_GRAPH_API_VERSION?.trim() || "",
  };
  const missing = Object.entries(configuration)
    .filter(([, value]) => !value)
    .map(([key]) => key);

  if (missing.length) return { errorCode: "WHATSAPP_NOT_CONFIGURED", missing };
  if (
    !/^\d+$/.test(configuration.phoneNumberId)
    || !/^\d{8,15}$/.test(configuration.recipient)
    || !/^[a-z0-9_]+$/.test(configuration.templateName)
    || !/^[a-z]{2}(?:_[A-Z]{2})?$/.test(configuration.templateLanguage)
    || !/^v\d+\.\d+$/.test(configuration.apiVersion)
  ) {
    return { errorCode: "WHATSAPP_CONFIGURATION_INVALID", missing: [] };
  }

  return { configuration, missing: [] };
}

export async function sendEnrollmentNotification(enrollment) {
  const { configuration, errorCode, missing } = readWhatsAppConfiguration();
  if (!configuration) {
    console.error("WhatsApp enrollment notification is unavailable", { errorCode, missing });
    return { status: "unavailable", errorCode, missing };
  }

  let response;
  try {
    response = await fetch(
      `https://graph.facebook.com/${configuration.apiVersion}/${configuration.phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${configuration.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: configuration.recipient,
          type: "template",
          template: {
            name: configuration.templateName,
            language: { code: configuration.templateLanguage },
            components: [{
              type: "body",
              parameters: [
                enrollment.reference,
                enrollment.name,
                enrollment.formationTitle,
                enrollment.selectedModule,
                enrollment.email,
                enrollment.phone,
              ].map((text) => ({ type: "text", text })),
            }],
          },
        }),
        signal: AbortSignal.timeout(8000),
      },
    );
  } catch (error) {
    const errorCode = error?.name === "TimeoutError" ? "WHATSAPP_TIMEOUT" : "WHATSAPP_NETWORK_ERROR";
    console.error("WhatsApp enrollment notification failed", { errorCode });
    return { status: "failed", errorCode };
  }

  let result;
  try {
    result = await response.json();
  } catch {
    console.error("WhatsApp enrollment notification returned an invalid response", { httpStatus: response.status });
    return { status: "failed", errorCode: "WHATSAPP_INVALID_RESPONSE" };
  }

  if (!response.ok) {
    const errorCode = String(result?.error?.code || `WHATSAPP_HTTP_${response.status}`);
    console.error("WhatsApp enrollment notification was rejected", { httpStatus: response.status, errorCode });
    return { status: "failed", errorCode };
  }

  const messageId = result?.messages?.[0]?.id;
  if (typeof messageId !== "string" || !messageId) {
    console.error("WhatsApp enrollment notification response did not include a message ID");
    return { status: "failed", errorCode: "WHATSAPP_MESSAGE_ID_MISSING" };
  }

  return { status: "accepted", messageId };
}
