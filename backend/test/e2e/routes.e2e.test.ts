// Every operation in docs/api/openapi.yaml has exactly one route in the code, with the same
// permission. If someone adds a route without a spec entry (or the other way round), this fails.
import { readFileSync } from 'node:fs';
import { PATH_METADATA, METHOD_METADATA } from '@nestjs/common/constants';
import { RequestMethod } from '@nestjs/common';
import { parse } from 'yaml';
import { OPENAPI_SPEC } from '../../src/app.setup.js';
import { PERMISSION_KEY } from '../../src/auth/require-permission.js';
import { AuthController } from '../../src/auth/auth.controller.js';
import { ProfileController } from '../../src/profile/profile.controller.js';
import { CatalogueController } from '../../src/catalogue/catalogue.controller.js';
import { CartController } from '../../src/cart/cart.controller.js';
import { OrdersController } from '../../src/orders/orders.controller.js';
import { UsersController } from '../../src/users/users.controller.js';

const controllers = [AuthController, ProfileController, CatalogueController, CartController, OrdersController, UsersController];

function routesInCode() {
  const routes = new Map<string, string>();
  for (const controller of controllers) {
    const base = (Reflect.getMetadata(PATH_METADATA, controller) as string) ?? '';
    for (const name of Object.getOwnPropertyNames(controller.prototype)) {
      const handler = (controller.prototype as unknown as Record<string, object>)[name];
      const path = Reflect.getMetadata(PATH_METADATA, handler) as string | undefined;
      if (name === 'constructor' || path === undefined) continue;
      const method = RequestMethod[Reflect.getMetadata(METHOD_METADATA, handler) as number].toLowerCase();
      const full = '/' + [base, path].filter((p) => p && p !== '/').join('/').replace(/:(\w+)/g, '{$1}');
      routes.set(`${method} ${full.replace(/\/$/, '') || '/'}`, Reflect.getMetadata(PERMISSION_KEY, handler));
    }
  }
  return routes;
}

function routesInSpec() {
  const spec = parse(readFileSync(OPENAPI_SPEC, 'utf8'));
  const routes = new Map<string, string>();
  for (const [path, item] of Object.entries<Record<string, { 'x-permission'?: string }>>(spec.paths)) {
    for (const method of ['get', 'post', 'put', 'patch', 'delete']) {
      if (item[method]) routes.set(`${method} ${path}`, item[method]['x-permission']!);
    }
  }
  return routes;
}

describe('code matches the API design', () => {
  it('has the same routes as openapi.yaml (45 operations)', () => {
    const code = [...routesInCode().keys()].sort();
    const spec = [...routesInSpec().keys()].sort();
    expect(code).toEqual(spec);
    expect(spec).toHaveLength(45);
  });

  it('protects each route with the permission named in openapi.yaml', () => {
    const code = routesInCode();
    for (const [route, permission] of routesInSpec()) {
      expect({ route, permission: code.get(route) }).toEqual({ route, permission });
    }
  });
});
