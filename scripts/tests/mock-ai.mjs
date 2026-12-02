import { createServer } from "node:http";

// Contract fixture only. It never contacts an external model or uses a real key.
export async function startMockAi() {
  const server = createServer(async (req, res) => {
    res.setHeader("content-type", "application/json");
    if (
      req.url !== "/v1/chat/completions" ||
      req.headers.authorization !== "Bearer test-only-not-a-real-key"
    ) {
      res.writeHead(401).end("{}");
      return;
    }
    let body = "";
    for await (const chunk of req) body += chunk;
    const input = JSON.parse(body);
    if (
      input.model !== "gpt-4.1-mini" ||
      !input.messages?.some((x) => x.role === "system")
    ) {
      res.writeHead(400).end("{}");
      return;
    }
    if (body.includes("TEST_PROVIDER_FAILURE")) {
      res.writeHead(503).end("{}");
      return;
    }
    if (body.includes("TEST_MALFORMED_REPLY")) {
      res.end(JSON.stringify({ choices: [] }));
      return;
    }
    const content = input.response_format
      ? JSON.stringify({
          title: "Тестовый черновик",
          body: "Уточните требования клиента перед подготовкой предложения.",
          nextAction: "Запросить техническое задание",
          score: null,
          scoreExplanation: "Данных недостаточно.",
          missingInformation: ["Техническое задание"],
        })
      : "Тестовый анализ: проверьте документацию, сроки и обеспечение контракта.";
    res.end(
      JSON.stringify({
        choices: [{ message: { role: "assistant", content } }],
      }),
    );
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { server, url: `http://127.0.0.1:${server.address().port}/v1` };
}
