// Collision metadata is independent of visual meshes and placement surfaces.
export function normalizeCollisionType(value) {
  return value === 'box' || value === 'none' ? value : 'detailed';
}

// Use the model's local bounds so the collider follows its rotation. The
// temporary geometry is never added to the scene and never uploaded to the GPU.
export function boxCollision(ctx, bounds, matrix) {
  if (!bounds || bounds.isEmpty()) throw Error('Modellens kollisionsgränser saknas.');
  const center = bounds.getCenter(new ctx.THREE.Vector3()),
    size = bounds.getSize(new ctx.THREE.Vector3());
  // Give flat models a small thickness so their faces are not degenerate.
  const g = new ctx.THREE.BoxGeometry(
    Math.max(size.x, 0.02),
    Math.max(size.y, 0.02),
    Math.max(size.z, 0.02)
  );
  try {
    const oct = new ctx.Octree(),
      pos = g.attributes.position,
      index = g.index;
    const vertex = (i) =>
      new ctx.THREE.Vector3()
        .fromBufferAttribute(pos, index.getX(i))
        .add(center)
        .applyMatrix4(matrix);
    for (let i = 0; i < index.count; i += 3)
      oct.addTriangle(new ctx.THREE.Triangle(vertex(i), vertex(i + 1), vertex(i + 2)));
    // Pad both sides before subdivision: triangles exactly on an octant
    // boundary can otherwise be lost through floating point rounding.
    oct.bounds.expandByScalar(0.001);
    oct.build();
    return oct;
  } finally {
    g.dispose();
  }
}
