import { storage } from 'three/tsl';
import type { StorageBufferAttribute, StorageBufferNode } from 'three/webgpu';

type SizedStorage = <const T extends 'vec4' | 'uvec4'>(
  attribute: StorageBufferAttribute,
  type: T,
  count: number
) => StorageBufferNode<T>;

/**
 * Build a storage node over `attribute`, preserving the explicit count on
 * revisions that use it. In r188 the attribute provides the size.
 *
 * Through r187 `storage(value, type, count)` keeps a count only when one is
 * passed: given a type string and no count, the node reports zero elements
 * and shares its identity with every other node over the same attribute.
 * r188 removed the parameter. The count is therefore passed on every
 * revision. Earlier revisions stay on the sized, per-node path, and r188
 * ignores the extra argument.
 *
 * @param attribute - The buffer the node reads or writes.
 * @param type - The element type of the WGSL array.
 * @param count - The number of elements in `attribute`.
 * @returns The storage node.
 */
export function sizedStorage<const T extends 'vec4' | 'uvec4'>(
  attribute: StorageBufferAttribute,
  type: T,
  count: number
): StorageBufferNode<T> {
  return (storage as unknown as SizedStorage)(attribute, type, count);
}
