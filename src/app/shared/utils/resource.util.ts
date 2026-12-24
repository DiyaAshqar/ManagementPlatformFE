import { Resource } from '@angular/core';

/**
 * The resource's value, or `undefined` while it has none.
 *
 * `resource.value()` throws once the request has failed, which would break every computed and template reading it.
 * Use this for optional data such as dropdown options; check `resource.error()` where the page shows the failure.
 */
export function resourceValue<T>(resource: Resource<T>): T | undefined {
  return resource.hasValue() ? resource.value() : undefined;
}
