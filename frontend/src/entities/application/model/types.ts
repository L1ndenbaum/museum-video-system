export type AppItem = {
  id: string;
  name: string;
  category: string;
  icon: string;
  desc: string;
  capabilities: string[];
  publisher: string;
  price: string;
  version: string;
  installed: boolean;
  calls?: string;
  status?: string;
};

export type ApiKey = {
  id: string;
  name: string;
  key: string;
  scope: string;
  createdAt: string;
  calls: string;
};
