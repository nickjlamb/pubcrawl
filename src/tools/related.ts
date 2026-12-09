import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/server";
import { elink, esummary } from "../lib/ncbi.js";
import { formatSummaryArticle } from "../lib/pubmed-format.js";
import { RelatedArticle } from "../types.js";

const schema = {
  pmid: z.string().describe("PubMed ID to find related articles for"),
  maxResults: z.number().min(1).max(100).default(10).describe("Maximum number of results"),
};

export function registerRelatedTool(server: McpServer): void {
  server.registerTool(
    "find_related",
    {
      description: "Find related articles for a given PubMed article. Returns similar papers ranked by relevance score using PubMed's neighbor algorithm. Retracted articles are flagged.",
      inputSchema: z.object(schema),
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
    },
    async (params) => {
      try {
        const linkResult = await elink({
          id: params.pmid,
          cmd: "neighbor_score",
          linkname: "pubmed_pubmed",
        });

        if (linkResult.links.length === 0) {
          return {
            content: [{ type: "text", text: JSON.stringify({ results: [], message: "No related articles found" }, null, 2) }],
          };
        }

        // Take top N results
        const topLinks = linkResult.links.slice(0, params.maxResults);
        const ids = topLinks.map((l) => l.id);
        const scoreMap = new Map(topLinks.map((l) => [l.id, l.score ?? 0]));

        const summaryData = await esummary({ id: ids });

        const articles: RelatedArticle[] = ids
          .filter((uid) => summaryData[uid])
          .map((uid) => {
            const doc = summaryData[uid] as Record<string, unknown>;
            return {
              ...formatSummaryArticle(uid, doc),
              relevance_score: scoreMap.get(uid) ?? 0,
            };
          });

        return {
          content: [{
            type: "text",
            text: JSON.stringify({ results: articles }, null, 2),
          }],
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return {
          content: [{ type: "text", text: `Error finding related articles: ${message}` }],
          isError: true,
        };
      }
    }
  );
}
