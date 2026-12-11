import { api } from '@/server/api';
import { publicRequest } from '@/server/request';
import { runtime } from '@/server/runtime';

export const dynamic = 'force-dynamic';
const handle = (request: Request) => api.fetch(publicRequest(request), runtime().bindings);

export { handle as GET, handle as HEAD, handle as OPTIONS, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
