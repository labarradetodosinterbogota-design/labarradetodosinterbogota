import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

/**
 * Code-split a named page export without changing existing module APIs.
 * Keeps route modules out of the initial bundle (Sonar-safe, typed).
 */
export function lazyPage<TProps extends object = Record<string, never>>(
  importer: () => Promise<Record<string, ComponentType<TProps>>>,
  exportName: string
): LazyExoticComponent<ComponentType<TProps>> {
  return lazy(async () => {
    const moduleExports = await importer();
    const Page = moduleExports[exportName];
    if (!Page) {
      throw new Error(`Export "${exportName}" no encontrado`);
    }
    return { default: Page };
  });
}
