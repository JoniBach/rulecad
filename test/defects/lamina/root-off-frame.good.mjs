// The same guide with the post reaching 0.84 mm into its base block: the block stands 2.16 mm out of the post, but its
// leaves' roots bear on the frame through it (the frame check counted the block as no frame before #802)
import { guided } from '../../../packages/flexures/test/own-block-guide.mjs';
export default () => guided({ post: 'into' });
