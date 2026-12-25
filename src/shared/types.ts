export interface TabInfo {
  id: number;
  title: string;
  domain: string;
}

export interface PageDocument extends TabInfo {
  text: string;
  documentId?: string;
}

export interface Passage {
  query: string;
  offset: number;
  before: string;
  after: string;
}

export interface NavigationRequest {
  tabId: number;
  documentId?: string;
  passage: Passage;
}

export interface SnippetPart {
  text: string;
  match: boolean;
}

export interface SearchResult extends TabInfo {
  snippet: SnippetPart[];
}
