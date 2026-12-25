export interface TabInfo {
  id: number;
  title: string;
  domain: string;
}

export interface PageDocument extends TabInfo {
  text: string;
}

export interface SnippetPart {
  text: string;
  match: boolean;
}

export interface SearchResult extends TabInfo {
  snippet: SnippetPart[];
}
