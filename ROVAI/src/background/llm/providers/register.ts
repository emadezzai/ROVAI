import { setModelResolver } from '../../../shared/llm/model-resolver';
import { resolveLanguageModel } from './resolver';

// Imported once by the service worker entry; shared/ code reaches providers only through this seam.
setModelResolver(resolveLanguageModel);
